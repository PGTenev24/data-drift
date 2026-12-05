/**
 * QR кодът като вграден SVG (изрисуван на сървъра — без QR библиотека в браузъра).
 * Фонът е винаги бял, а модулите — черни, независимо от темата: скенерите четат само тъмно върху светло.
 */
export function QrCode({ svg, label }: { svg: string; label: string }) {
  return (
    <div
      role="img"
      aria-label={label}
      data-testid="install-qr"
      className="aspect-square w-full max-w-[min(100%,26rem)] rounded-2xl border-2 border-border bg-white p-2 lg:max-w-[34rem] [&>svg]:block [&>svg]:size-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
