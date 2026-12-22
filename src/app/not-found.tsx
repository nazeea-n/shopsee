import Link from "next/link";

export default function NotFound() {
  return <section style={{ minHeight: "60vh", padding: "3rem 1.5rem", textAlign: "center" }}><h1>Page not found</h1><p>The link may be old or mistyped.</p><Link className="button-primary" href="/products">Browse products</Link></section>;
}