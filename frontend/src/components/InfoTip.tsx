import { Info } from "lucide-react";

interface Props {
  text: string;
}

export default function InfoTip({ text }: Props) {
  return (
    <span className="relative inline-flex items-center group cursor-help ml-1 align-middle">
      <Info
        size={10}
        className="text-slate-500 group-hover:text-sky-300 transition shrink-0"
      />
      <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 fixed sm:absolute left-4 right-4 sm:left-0 sm:right-auto bottom-auto sm:bottom-full mb-1.5 z-50 sm:w-56 rounded-lg border border-slate-700 bg-[#070d18]/95 px-2.5 py-2 text-[10px] leading-relaxed text-slate-200 font-normal normal-case tracking-normal shadow-xl">
        {text}
      </span>
    </span>
  );
}
