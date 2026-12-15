import {
  ArrowRight, ArrowLeft, BadgeCheck, BookOpen, Bot, BrainCircuit, CalendarDays, ChartColumn, Check, ChevronRight, CircleAlert, CircleCheck, CircleX, ClipboardCheck, Clock, CloudCheck, CloudOff, Code, Download,
  Eye, EyeOff, FileText, FlaskConical, Flag, GraduationCap, HeartHandshake, History, House, Inbox, Info, Languages, ListChecks, Lock, Medal, Menu, MessageSquare, Package, PenLine, PenTool, Play, RotateCcw,
  Search, Send, ShieldCheck, Siren, SlidersHorizontal, Settings, Target, TrendingUp, Trophy, TriangleAlert, Upload, UserCog, Users, UsersRound, Wallet, Wrench, X, Gauge, Layers, Mail, Plane, Camera, Shield, Rocket, Palette,
  Ban, Hourglass, Footprints, Pencil, Eraser, Coins, FileCheck,
} from "lucide";
import type { IconNode } from "lucide";
import { Safe } from "./h";

type Node = IconNode;
const ICONS: Record<string, Node> = {
  arrowRight: ArrowRight, arrowLeft: ArrowLeft, badgeCheck: BadgeCheck, book: BookOpen, bot: Bot, brain: BrainCircuit, calendar: CalendarDays, chart: ChartColumn, check: Check, chevron: ChevronRight,
  alert: CircleAlert, circleCheck: CircleCheck, circleX: CircleX, clipboard: ClipboardCheck, clock: Clock, cloud: CloudCheck, cloudOff: CloudOff, code: Code, download: Download, eye: Eye, eyeOff: EyeOff,
  file: FileText, flask: FlaskConical, flag: Flag, grad: GraduationCap, heart: HeartHandshake, history: History, home: House, inbox: Inbox, info: Info, languages: Languages, list: ListChecks, lock: Lock,
  medal: Medal, menu: Menu, message: MessageSquare, package: Package, penLine: PenLine, pen: PenTool, play: Play, reset: RotateCcw, search: Search, send: Send, shield: ShieldCheck, siren: Siren, sliders: SlidersHorizontal,
  settings: Settings, target: Target, trend: TrendingUp, trophy: Trophy, warn: TriangleAlert, upload: Upload, userCog: UserCog, users: Users, squad: UsersRound, wallet: Wallet, wrench: Wrench, x: X, gauge: Gauge,
  layers: Layers, mail: Mail, plane: Plane, camera: Camera, shieldPlain: Shield, rocket: Rocket, palette: Palette, ban: Ban, hourglass: Hourglass, steps: Footprints, pencil: Pencil, eraser: Eraser, coins: Coins, fileCheck: FileCheck,
};
export type IconName = keyof typeof ICONS;

export const DOMAIN_ICON: Record<string, IconName> = { Coding: "code", Robotics: "bot", AI: "brain", Engineering: "wrench", Design: "pen", Science: "flask", Collaboration: "users" };

/** Inline SVG from the Lucide icon data. Always used next to a text label, so it is hidden from screen readers. */
export function icon(name: IconName, size = 18): Safe {
  const node = ICONS[name];
  if (!node) throw new Error(`Unknown icon ${String(name)}`);
  const inner = node.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}="${v}"`).join(" ")}/>`).join("");
  return new Safe(`<svg class="i" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`);
}
