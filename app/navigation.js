import Link from "next/link";
import { Card } from "../components/ui/card.js";

export default function Navigation({ lang, active }) {
  const items = [
    { href: "/", key: "screener", it: "Screener", en: "Screener" },
    { href: "/market", key: "market", it: "Mercati", en: "Markets" },
    { href: "/portfolio", key: "portfolio", it: "Portafoglio", en: "Portfolio" },
    { href: "/future-seasonality", key: "seasonality", it: "Stagionalità", en: "Seasonality" },
    { href: "/research-ranking", key: "research-ranking", it: "Ricerca ETF", en: "ETF research" },
    { href: "/education", key: "education", it: "Formazione", en: "Learn" },
  ];
  return <Card as="nav" className="appNavigation" aria-label={lang === "en" ? "Main navigation" : "Navigazione principale"}>
    {items.map((item) => <Link key={item.key} href={item.href} className={active === item.key ? "active" : ""} aria-current={active === item.key ? "page" : undefined}>{item[lang === "en" ? "en" : "it"]}</Link>)}
  </Card>;
}
