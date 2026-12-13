# Complete Project Folder Structure

```text
lpg-detection/
├── README.md
├── .gitignore
├── docs/
│   ├── hardware-wiring.md          # Connection table
│   ├── circuit-diagram.md          # Wiring / block diagrams
│   ├── mqtt-configuration.md       # Topics, TLS, payloads
│   ├── database-schema.md          # History store schema
│   ├── installation-windows.md     # PowerShell install guide
│   ├── implementation-stages.md    # Beginner stage walkthrough
│   ├── testing.md                  # End-to-end test plan
│   ├── troubleshooting.md          # Common fixes
│   └── project-structure.md        # This file
├── firmware/
│   └── esp32-gas-safety/
│       ├── config.h                # Wi-Fi, MQTT, pins, thresholds
│       └── esp32-gas-safety.ino    # Complete local-safety firmware
├── backend/
│   ├── package.json
│   ├── .env.example
│   ├── .env                        # Local secrets (gitignored)
│   ├── data/
│   │   └── safety.json             # Created at runtime
│   └── src/
│       ├── index.js                # Express + Socket.IO entry
│       ├── config.js
│       ├── db/
│       │   ├── database.js
│       │   └── init.js
│       ├── mqtt/
│       │   └── mqttClient.js
│       ├── socket/
│       │   └── socketHub.js
│       ├── routes/
│       │   └── api.js
│       └── services/
│           ├── stateService.js
│           ├── historyService.js
│           └── commandService.js
├── dashboard/
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html
│   ├── .env.example
│   ├── .env
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── styles/index.css
│       ├── hooks/useSafetySocket.js
│       └── components/
│           ├── OverviewPanel.jsx
│           ├── SensorPanel.jsx
│           ├── ServoPanel.jsx
│           ├── AlarmPanel.jsx
│           ├── DevicePanel.jsx
│           └── AnalyticsPanel.jsx
└── scripts/
    └── setup.ps1                   # Windows one-shot dependency setup
```
