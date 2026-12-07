import Image from "next/image";

export function CafeImage({ src, name, hero = false, placeholder = true }: { src: string; name: string; hero?: boolean; placeholder?: boolean }) {
  const isRemote = /^https?:\/\//.test(src);
  return <div className={`cafe-image ${hero ? "hero-image" : ""}`}>
    {isRemote ? (
      <Image src={src} alt={placeholder ? `Ilustrasi placeholder suasana ${name}, bukan foto kafe sungguhan` : `Foto ${name}`} fill unoptimized sizes={hero ? "(min-width: 1024px) 50vw, 100vw" : "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"} preload={hero} className="object-cover" />
    ) : (
      <Image src={src} alt={placeholder ? `Ilustrasi placeholder suasana ${name}, bukan foto kafe sungguhan` : `Foto suasana ${name}`} fill sizes={hero ? "(min-width: 1024px) 50vw, 100vw" : "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"} preload={hero} className="object-cover" />
    )}
    {placeholder && <span className="image-caption">Ilustrasi suasana · bukan foto kafe</span>}
  </div>;
}
