"use client";

import { useEffect, useRef } from "react";
import { GitBranch } from "lucide-react";
import styles from "./repository-walkthrough.module.css";

const stages = [
  ["API route", "Start at the request.", "The analyze route checks the session and passes a public repository URL to the scanner.", "app/api/v1/analyze/route.ts"],
  ["Analysis service", "Follow the handoff.", "The route imports analyzeRepository. This service coordinates the scan and brings file, framework, and language analysis together.", "services/analysis.service.ts"],
  ["File service", "Reach the source.", "One import leads to the file service. Its helpers walk directories, read files, and count lines for the analysis.", "services/file.service.ts"],
];

export function RepositoryWalkthrough() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = ref.current!;
    const chapters = Array.from(root.querySelectorAll<HTMLElement>("article"));
    const media = matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 520px)");
    let frame = 0;
    function measure() {
      frame = 0;
      if (!media.matches) { delete root.dataset.motion; return; }
      root.dataset.motion = "on";
      const mobile = window.innerWidth <= 720;
      const focus = window.innerHeight * (mobile ? .69 : .52);
      const centers = chapters.map(chapter => {
        const bounds = chapter.getBoundingClientRect();
        return bounds.top + bounds.height / 2;
      });
      const t = Math.max(0, Math.min(1, (focus - centers[0]) / (centers[2] - centers[0])));
      root.style.setProperty("--progress", String(t));
      root.dataset.stage = String(Math.round(t * 2));
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(measure); }
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    media.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      media.removeEventListener("change", schedule);
    };
  }, []);

  return <section id="discover" ref={ref} className={styles.story} aria-labelledby="walkthrough-title">
    <header><GitBranch size={22}/><h2 id="walkthrough-title">Anatomy of a scan</h2></header>
    <div className={styles.layout}>
      <figure className={styles.map}><figcaption>Neptune <span>/</span> Import trace</figcaption>
        <ol>{stages.map(([label,,,file]) => <li key={file}><b>{label}</b><code>{file}</code></li>)}</ol>
      </figure>
      <div className={styles.chapters}>{stages.map(([label,title,body],i) =>
        <article key={label}><small>0{i+1} / {label}</small><h3>{title}</h3><p>{body}</p></article>)}</div>
    </div>
  </section>;
}
