Smart Factory KU - Work archive
Date: 2026-12-08 (Asia/Bangkok)
Branch: dashboard/mir-112-130-live

Contents
- dashboard/web-app/lab-local/route-editor.html: Route Lab and mission-control UI snapshot, including the one-second Beep controls for MiR .112 and .130.
- dashboard/web-app/lab-local/mir-readonly-proxy.cjs: local gateway snapshot, including guarded Beep mission creation and queue submission.
- dashboard/web-app/README.md: current Route Lab documentation snapshot.
- .env.example: credential-free environment template.

Work recorded
- Added a separate Beep test path for MiR .112 and .130. The generated hidden mission is restricted to a one-second sound action, short wait, and sound stop; it does not contain movement actions. The gateway checks robot state, queue, joystick ownership, API permissions, confirmation, and cooldown before enqueueing.
- Improved Route Lab mission selection and start controls, with a separate confirmation before sending a real mission to MiR .130.
- Kept real credentials in the local .env file; it is ignored by Git. The archived .env.example contains blank credentials and disabled control flags.
- Audited the live MiR map feeds for the next location-calibration task. The API returned distinct map IDs for .112 and .130. Both report 0.05 m/pixel, origin (0,0), and origin theta 0. The returned native map images were 1712x1141 (.112) and 3554x2832 (.130). The current route-map projection still uses manually configured anchors and a fixed 1.72 scale; this has not been validated as exact against the floor-plan image. No map calibration is claimed in this archive.

Checks and observations
- The .env file is ignored by Git (confirmed with git check-ignore).
- MiR position and map metadata were read through the local gateway. Robot readings are time-sensitive and are not treated as persistent state in this archive.
- The Beep buttons were confirmed in the WebApp and their confirmation dialogs were accepted for both robots. The subsequent independent direct MiR mission/queue verification returned HTTP 401, so physical sound and queue completion are NOT VERIFIED.
- No Git push has been performed as part of this archive yet.

Secrets and generated data
- Do not add .env, authorization headers, access tokens, or raw credential screenshots to this archive.
- Native MiR map image files are not copied here; only their non-secret dimensions and map metadata relevant to calibration are recorded.
