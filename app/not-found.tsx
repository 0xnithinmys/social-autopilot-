import Link from "next/link";
import { KiteMark } from "@/components/Kite";

export default function NotFound() {
  return (
    <div className="lost">
      <KiteMark size={90} />
      <h1>This page is not here</h1>
      <p>It was deleted, or the address is wrong.</p>
      <Link className="btn ink" href="/">
        Go home
      </Link>
    </div>
  );
}
