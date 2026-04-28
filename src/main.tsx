import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import PinGate from "./components/PinGate";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <PinGate>
    <App />
  </PinGate>,
);
