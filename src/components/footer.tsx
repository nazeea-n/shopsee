import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-top">
          <div className="footer-brand">
            <Link className="brand brand-light" href="/"><span className="brand-mark">s</span>shopsee<span className="brand-dot">.</span></Link>
            <p>Good things, thoughtfully found.<br />A little more joy in your everyday.</p>
          </div>
          <div><h3>Explore</h3><Link href="/products">Shop all</Link><Link href="/products?sort=newest">New arrivals</Link><Link href="/products?sort=discount">Offers</Link><Link href="/wishlist">Your wishlist</Link></div>
          <div><h3>Help &amp; info</h3><Link href="/account">My account</Link><Link href="/account?tab=orders">Order history</Link><Link href="/delivery">Delivery info</Link><a href="mailto:hello@shopsee.com">Contact us</a></div>
          <div className="newsletter"><h3>A note from us</h3><p>Have a question or a thoughtful idea? We’d love to hear from you.</p><a className="footer-contact" href="mailto:hello@shopsee.com">Say hello <ArrowRight size={16} /></a></div>
        </div>
        <div className="footer-bottom"><span>© {new Date().getFullYear()} SHOPSEE. Made for the everyday.</span><span>Secure checkout · Cash on delivery</span></div>
      </div>
    </footer>
  );
}
