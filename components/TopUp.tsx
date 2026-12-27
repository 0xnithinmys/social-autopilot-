"use client";

import { useEffect, useRef, useState } from "react";
import BuyCredits, { type BuyProps } from "./BuyCredits";
import { IconClose } from "./icons";

export const openTopUp = () => window.dispatchEvent(new Event("kite:topup"));
export const TopUpButton = ({ className = "btn credit", children }: { className?: string; children: React.ReactNode }) => (
  <button type="button" className={className} onClick={openTopUp}>
    {children}
  </button>
);

/** The recharge sheet. It opens over any page, so nobody loses what they were doing. */
export default function TopUp(p: BuyProps) {
  const box = useRef<HTMLDialogElement>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    const open = () => {
      setRound((r) => r + 1);
      if (!box.current?.open) box.current?.showModal();
    };
    window.addEventListener("kite:topup", open);
    return () => window.removeEventListener("kite:topup", open);
  }, []);
  return (
    <dialog ref={box} className="sheet" aria-label="Add credits" onClick={(e) => e.target === e.currentTarget && box.current?.close()}>
      <div className="sheet-in">
        <button type="button" className="icon-btn sheet-x" aria-label="Close" onClick={() => box.current?.close()}>
          <IconClose size={18} />
        </button>
        {/* The payment window of Razorpay cannot appear above an open dialog, so the sheet steps aside for it. */}
        <BuyCredits key={round} {...p} heading onHide={() => box.current?.close()} onShow={() => box.current?.showModal()} onDone={() => box.current?.close()} />
      </div>
    </dialog>
  );
}
