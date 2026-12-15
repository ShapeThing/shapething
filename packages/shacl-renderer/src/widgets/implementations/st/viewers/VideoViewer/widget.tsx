import { useContentLanguage } from "@/outputs/render/hooks/useContentLanguage.tsx";
import { useAllowedUrls } from "@/helpers/requestGuard.ts";
import { valueNodeLabel } from "@/resolution/label.ts";
import type { WidgetProps } from "@/widgets/types.ts";
import Link from "@/outputs/render/components/Link/index.tsx";
import "./style.css";

/**
 * A video file URL as the browser's own video player. Only the metadata (the duration and the
 * size) loads up front; the file itself loads when played. A browser that can't play it shows a
 * link to the file.
 */
export default function VideoViewer({ shape, term }: WidgetProps) {
  const { activeLanguage } = useContentLanguage();
  const label = valueNodeLabel({ term, propertyShape: shape, languages: [activeLanguage] }).value;

  // With enableExternalRequestApproval only once its origin is allowed (helpers/requestGuard.ts).
  const allowed = useAllowedUrls(term.value);
  if (!allowed) return null;

  return (
    // eslint-disable-next-line jsx-a11y/media-has-caption -- the value is only the file; there is no captions file to point a <track> at
    <video
      className="st-video-viewer"
      src={term.value}
      controls
      preload="metadata"
      aria-label={label}
    >
      <Link href={term.value} target="_blank" rel="noopener noreferrer">
        {label}
      </Link>
    </video>
  );
}
