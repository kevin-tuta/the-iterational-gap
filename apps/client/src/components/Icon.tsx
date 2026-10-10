import { ICONS, type IconName } from "@dtg/ui";

/** An icon from the shared set. The path data is our own constant, never user input. */
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg className="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[name] }} />;
}
