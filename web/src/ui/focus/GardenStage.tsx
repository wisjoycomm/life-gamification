type Props = { progress: number; grown: number; withered: boolean };

export default function GardenStage({ progress, grown, withered }: Props) {
  return (
    <svg className="focus-art" viewBox="0 0 350 236" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <ellipse className="focus-hill" cx="175" cy="203" rx="205" ry="55" />
      {grown > 0 && <g>
        <rect x="62" y="124" width="6" height="26" className="focus-trunk" />
        <ellipse cx="65" cy="113" rx="16" ry="17" fill="#84a98c" className="focus-leaves" />
      </g>}
      {grown > 1 && <g>
        <rect x="282" y="128" width="6" height="24" className="focus-trunk" />
        <ellipse cx="285" cy="118" rx="14" ry="14" fill="#a3b18a" className="focus-leaves" />
      </g>}
      <circle cx="175" cy="89" r="55" className="focus-aura" />
      <g transform={`translate(175 144) scale(${withered ? 0.55 : 0.24 + progress * 0.76})`}>
        <rect x="-5" y="-48" width="10" height="48" rx="3" className="focus-trunk" />
        <ellipse cx="0" cy="-65" rx="33" ry="31" className={withered ? "focus-wilt" : "focus-crown"} />
        {!withered && <ellipse cx="0" cy="-87" rx="19" ry="17" fill="#52b788" />}
      </g>
    </svg>
  );
}
