"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <section style={{ minHeight: "60vh", padding: "3rem 1.5rem", textAlign: "center" }}><h1>This page did not load</h1><p>Check your connection and try again.</p><button type="button" className="button-primary" onClick={reset}>Try again</button></section>;
}