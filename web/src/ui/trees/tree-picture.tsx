"use client";

import { useEffect, useRef, useState } from "react";
import { describeTree, variantColors } from "../focus/garden-pcg";
import { isPalm } from "../focus/tree-palm";
import { FRAME } from "../focus/tree-still";
import { pictureOf, shotKey, takePicture, type Shot } from "./tree-pictures";

const css = (color: number) => `#${color.toString(16).padStart(6, "0")}`;

/** Stands in for a picture that is not there yet, or never comes because the browser cannot draw it. */
function Sketch({ shot }: { shot: Shot }) {
  const { bark, foliage } = variantColors(shot.species, describeTree(shot).variant);
  return (
    <svg className="tree-sketch" viewBox={`${FRAME.x} ${FRAME.y} ${FRAME.width} ${FRAME.height}`} aria-hidden="true">
      <g transform={`scale(${0.2 + 0.8 * (shot.progress ?? 1)})`}>
        <path d="M-9 0Q-4-24-5-60h10Q4-24 9 0Z" fill={css(bark[0])} />
        {shot.species === "pine"
          ? <path d="M0-148 50-16H-50Z" fill={css(foliage[1])} />
          : isPalm(shot.species) ? <path d="M0-74C-22-104-52-92-62-58-46-76-28-76-14-68-38-62-46-44-44-26-32-50-14-62 0-66 14-62 32-50 44-26 46-44 38-62 14-68 28-76 46-76 62-58 52-92 22-104 0-74Z" fill={css(foliage[1])} />
          : <path d="M-66-72a28 28 0 0 1 22-38 46 40 0 0 1 86-4 30 30 0 0 1 22 44 24 18 0 0 1-38 10 60 26 0 0 1-60 0 24 18 0 0 1-32-12Z" fill={css(foliage[1])} />}
      </g>
    </svg>
  );
}

function Picture(props: { shot: Shot }) {
  const host = useRef<HTMLSpanElement>(null);
  const [shot] = useState(props.shot); // Another shot has another key.
  const [url, setUrl] = useState(() => pictureOf(shot));
  useEffect(() => {
    if (url || !host.current) return;
    let leave = () => {};
    const watcher = new IntersectionObserver((entries) => {
      leave();
      if (entries.at(-1)?.isIntersecting) leave = takePicture(shot, setUrl);
    }, { rootMargin: "300px" });
    watcher.observe(host.current);
    return () => { watcher.disconnect(); leave(); };
  }, [shot, url]);
  return <span className="tree-picture" ref={host}>{url ? <img src={url} alt="" /> : <Sketch shot={shot} />}</span>;
}

/** A tree on its own. The text beside it has to say what it is. */
export const TreePicture = ({ shot }: { shot: Shot }) => <Picture key={shotKey(shot)} shot={shot} />;
