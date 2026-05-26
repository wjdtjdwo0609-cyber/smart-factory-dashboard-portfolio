import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Register custom push notification service worker alongside PWA SW
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw-push.js').catch((err) => {
    console.log('Push SW registration skipped:', err);
  });
}

createRoot(document.getElementById("root")!).render(<App />);
