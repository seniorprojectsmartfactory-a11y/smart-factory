const fs = require('node:fs');
const path = require('node:path');

const base = 'http://127.0.0.1:1881';
const route = '/vision-qc-test';
const apiHeaders = {'Node-RED-API-Version': 'v2'};

async function readResponse(url, options) {
    const response = await fetch(base + url, {...options, signal: AbortSignal.timeout(10000)});
    if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
    return response;
}

async function update() {
    const bundled = JSON.parse(fs.readFileSync(path.join(__dirname, 'station-a-realsense-rgb.flow.json'), 'utf8'));
    const replacement = bundled.find(node => node.type === 'function');
    const {rev, flows} = await (await readResponse('/flows', {headers: apiHeaders})).json();
    if (!rev || !Array.isArray(flows)) throw new Error('Node-RED did not return a flow revision.');

    const entries = flows.filter(node => node.type === 'http in' && node.method === 'get' && node.url === route);
    const [entry] = entries;
    const [renderId] = entry?.wires?.[0] ?? [];
    const render = flows.find(node => node.id === renderId && node.z === entry.z);
    const [responseId] = render?.wires?.[0] ?? [];
    const response = flows.find(node => node.id === responseId && node.z === entry.z);
    if (entries.length !== 1 || entry.wires[0].length !== 1 || render?.type !== 'function' ||
        render.name !== replacement.name || !render.func?.includes('station-a-realsense-rgb-last-live-result') ||
        render.wires[0]?.length !== 1 || response?.type !== 'http response') {
        throw new Error('The existing RealSense flow could not be identified. No changes were deployed.');
    }

    if (render.func !== replacement.func) {
        render.func = replacement.func;
        await readResponse('/flows', {
            method: 'POST',
            headers: {...apiHeaders, 'Content-Type': 'application/json', 'Node-RED-Deployment-Type': 'nodes'},
            body: JSON.stringify({rev, flows}),
        });
    }

    const page = await (await readResponse(route)).text();
    if (!page.includes('id="reference"') || !page.includes('Object #')) {
        throw new Error('The camera page did not return the tracking controls.');
    }
    console.log(`Object tracking is ready at ${base}${route}`);
}

update().catch(error => {
    console.error(`Update failed on port 1881: ${error.message}`);
    if (error.cause?.message) console.error(error.cause.message);
    process.exitCode = 1;
});
