import "@fontsource/big-shoulders-stencil-display/500";
import "@fontsource/big-shoulders-stencil-display/700";
import "@fontsource/mukta/400";
import "@fontsource/mukta/600";
import "@fontsource/mukta/700";
import "@fontsource/courier-prime/400";
import "@fontsource/courier-prime/700";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
