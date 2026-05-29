import Image from "next/image";
import { cn } from "@/lib/utils";
import VeyraBlack from "@/app/assets/Veyra-Black.png";
import VeyraWhite from "@/app/assets/Veyra-White.png";

export function VeyraMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative inline-block h-6 w-6 shrink-0",
        className,
      )}
      aria-hidden="true"
    >
      <Image
        src={VeyraBlack}
        alt=""
        fill
        sizes="32px"
        className="object-contain dark:hidden"
        priority
      />
      <Image
        src={VeyraWhite}
        alt=""
        fill
        sizes="32px"
        className="hidden object-contain dark:block"
        priority
      />
    </span>
  );
}

export function VeyraLogo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <VeyraMark className="h-7 w-7" />
      <span className="text-base font-semibold tracking-tight">Veyra</span>
    </div>
  );
}
