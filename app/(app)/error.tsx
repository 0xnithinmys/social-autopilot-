"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="lost">
      <h1>This page could not be loaded</h1>
      <p>Your posts and credits are safe. Try again, or come back in a minute.</p>
      <button className="btn ink" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
