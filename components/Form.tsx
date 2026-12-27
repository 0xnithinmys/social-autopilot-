"use client";

import { startTransition } from "react";

/**
 * A form that keeps what was typed and chosen. React empties a form once its action has run: after a mistake everything
 * would have to be typed again, and switches would jump back to how the page loaded.
 */
export default function Form({ action, ...rest }: Omit<React.ComponentProps<"form">, "action" | "onSubmit"> & { action: (form: FormData) => void }) {
  return (
    <form
      {...rest}
      action={action}
      onSubmit={(e) => {
        e.preventDefault();
        // With the button that was pressed, so a form can have a Back button that also keeps what was entered.
        const form = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => action(form));
      }}
    />
  );
}
