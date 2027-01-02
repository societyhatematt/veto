import { Disclaimer } from "./Disclaimer";

export function SiteFooter() {
  return (
    <div className="site-footer" id="site-footer">
      <Disclaimer /><p><a href="https://github.com/societyhatematt/veto">GitHub</a> · <a href="https://t.me/VetoVaultBot">Telegram @VetoVaultBot</a></p>
    </div>
  );
}
