/* eslint-disable @next/next/no-img-element */
type T = { shortName: string; color: string; logoUrl?: string | null };

/** Team logo, or a colour badge with the short name when no logo is uploaded. */
export function TeamBadge({ team, size = 40 }: { team: T; size?: number }) {
  if (team.logoUrl) {
    return <img src={team.logoUrl} alt={team.shortName} width={size} height={size} className="shrink-0 rounded-full bg-white/5 object-contain" style={{ width: size, height: size }} />;
  }
  return (
    <span
      className="display grid shrink-0 place-items-center rounded-full font-bold text-white"
      style={{ width: size, height: size, background: team.color, fontSize: size * (team.shortName.length > 3 ? 0.27 : 0.34), textShadow: "0 1px 2px rgba(0,0,0,.5)" }}
    >
      {team.shortName}
    </span>
  );
}
