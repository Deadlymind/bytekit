import { ChainDemo } from "@/components/home/chain-demo";
import { Deck } from "@/components/home/deck";
import { Entry } from "@/components/home/entry";
import s from "@/components/home/home.module.css";
import { Puncher } from "@/components/home/puncher";
import { Frame } from "@/components/shell/frame";
import { siteConfig } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: siteConfig.name,
  description: siteConfig.description,
  url: siteConfig.url,
  applicationCategory: "DeveloperApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires a modern web browser with JavaScript enabled",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  featureList: TOOLS.map((tool) => tool.title),
};

export default function HomePage() {
  return (
    <Frame>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Entry />
      <section className={`${s.part} wrap`} aria-labelledby="deck-title">
        <div>
          <h2 id="deck-title">The whole deck</h2>
          <p className={s.intro}>The colour of a card says what it is for, and its holes spell its name. Turn a card over to read them.</p>
        </div>
        <Deck />
      </section>
      <div className={`${s.dark} on-bed`}>
        <section className={`${s.part} wrap`} aria-labelledby="chain-title">
          <div>
            <h2 id="chain-title">Pass a result on</h2>
            <p className={s.intro}>What comes out of one tool goes into the next one. Keep the steps as a chain, give it a name, and run it again on another text.</p>
          </div>
          <ChainDemo />
        </section>
      </div>
      <section className={`${s.part} wrap`} aria-labelledby="punch-title">
        <div>
          <h2 id="punch-title">Punch a card of your own</h2>
          <p className={s.intro}>Eighty columns, twelve rows, one letter in each column. This is the card code of the 1960s, the one with small letters, and a card reader of that time could read your card.</p>
        </div>
        <Puncher />
      </section>
    </Frame>
  );
}
