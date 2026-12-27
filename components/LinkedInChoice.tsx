import { linkedInPagesOpen } from "@/lib/env";
import { IconUser, PlatformIcon } from "./icons";

/** The two ways to post on LinkedIn, as plain links: signing in happens at LinkedIn. */
export const LinkedInChoice = ({ ready }: { ready: boolean }) =>
  ready ? (
    <div className="ways">
      <a href="/api/auth/linkedin/start?as=person">
        <IconUser size={22} />
        <span>
          <b>Post as me</b>
          <small>People see more from people than from pages</small>
        </span>
      </a>
      {linkedInPagesOpen() ? (
        <a href="/api/auth/linkedin/start?as=page">
          <PlatformIcon platform="linkedin" size={22} />
          <span>
            <b>Post as my company page</b>
            <small>Kite can see views and likes, and learns from them</small>
          </span>
        </a>
      ) : (
        <div className="soon">
          <PlatformIcon platform="linkedin" size={22} />
          <span>
            <b>
              Post as my company page <em>Coming soon</em>
            </b>
            <small>Post as yourself for now, and switch when it opens</small>
          </span>
        </div>
      )}
    </div>
  ) : (
    <p className="msg">Connecting LinkedIn opens soon. Your posts wait as drafts until then.</p>
  );
