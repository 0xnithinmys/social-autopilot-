import { Logo } from "@/components/Kite";
import { Roofs } from "@/components/Roofs";
import Sky from "@/components/Sky";
import { activePlatforms } from "@/lib/env";
import { PLATFORM_LABEL } from "@/lib/format";
import { WELCOME_CREDITS } from "@/lib/pricing";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="door">
      <section className="sky dusk door-sky">
        <Logo size={34} />
        <div className="door-text">
          <h2>{new Intl.ListFormat("en-GB").format(activePlatforms().map((p) => PLATFORM_LABEL[p]))} posts every day, written for you.</h2>
          <p>Give Guava Kite your website. It learns what you sell, then writes, designs and posts for you. The first {WELCOME_CREDITS} credits are free.</p>
        </div>
        <ul className="door-line" aria-hidden="true">
          {(["split", "chat", "magazine"] as const).map((l) => (
            <li key={l}>
              <i className="peg" />
              <img src={`/layouts/${l}.jpg`} alt="" width={216} height={270} />
            </li>
          ))}
        </ul>
        <Roofs />
        <Sky height={0.42} />
      </section>
      <main className="door-form">
        <div>
          <span className="only-small">
            <Logo size={30} />
          </span>
          {children}
        </div>
      </main>
    </div>
  );
}
