import { upcomingPlatforms } from "@/lib/env";
import { PLATFORM_LABEL } from "@/lib/format";
import { PlatformIcon } from "./icons";

/** The platforms that are built but not open to customers yet. Add one to PLATFORMS to open it. */
export const ComingSoon = () =>
  upcomingPlatforms().length ? (
    <div className="ways">
      {upcomingPlatforms().map((p) => (
        <div key={p} className="soon">
          <PlatformIcon platform={p} size={22} />
          <span>
            <b>
              {PLATFORM_LABEL[p]} <em>Coming soon</em>
            </b>
            <small>{p === "x" ? "Short posts written for X (Twitter)" : p === "threads" ? "Short posts, pictures and polls for Threads" : "Pictures and carousels with their own captions"}</small>
          </span>
        </div>
      ))}
    </div>
  ) : null;
