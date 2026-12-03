import katex from "katex";
import "katex/dist/katex.min.css";

// Expose KaTeX for node views (math block/inline).
(window as unknown as { katex: typeof katex }).katex = katex;

export {};
