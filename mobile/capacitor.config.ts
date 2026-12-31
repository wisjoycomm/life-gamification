import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.lifeos.rpg",
  appName: "LifeOS RPG",
  webDir: "../web/out-app",
  backgroundColor: "#f4efe6",
  plugins: {
    // The page reaches behind the clock and the navigation bar (viewport-fit=cover in web/src/app/layout.tsx). Dark icons on paper.
    SystemBars: { initialViewportFitValueHint: "cover", style: "LIGHT" },
  },
};

export default config;
