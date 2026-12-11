import { createRoot } from "react-dom/client";
import { App } from "./app";
import { Studio } from "./studio/Studio";
import "./style.css";

createRoot(document.getElementById("root")!).render(new URLSearchParams(location.search).has('legacy') ? <App /> : <Studio />);
