import {
  Activity, Baby, BookHeart, Feather, Flower2, Grape, LibraryBig, Sprout, Theater, Blocks, BookOpen, Brain, ChessKnight, Drama, Drum, Dumbbell, Goal, GraduationCap, Guitar, Hammer,
  HeartPulse, Languages, Library, MicVocal, Music, Palette, PersonStanding, Piano, Puzzle, Scissors, Shield,
  Sparkles, Target, Trophy, Volleyball, type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  dumbbell: Dumbbell,
  music: Music,
  languages: Languages,
  palette: Palette,
  "book-open": BookOpen,
  "graduation-cap": GraduationCap,
  puzzle: Puzzle,
  baby: Baby,
  trophy: Trophy,
  scissors: Scissors,
  library: Library,
  volleyball: Volleyball,
  goal: Goal,
  "chess-knight": ChessKnight,
  brain: Brain,
  shield: Shield,
  "person-standing": PersonStanding,
  "heart-pulse": HeartPulse,
  target: Target,
  hammer: Hammer,
  guitar: Guitar,
  piano: Piano,
  drum: Drum,
  drama: Drama,
  "mic-vocal": MicVocal,
  activity: Activity,
  blocks: Blocks,
  flower: Flower2,
  grape: Grape,
  sprout: Sprout,
  theater: Theater,
  "library-big": LibraryBig,
  feather: Feather,
  "book-heart": BookHeart,
};

export const ICON_NAMES = Object.keys(ICONS);

export function CategoryIcon({ name, className, style }: { name: string; className?: string; style?: React.CSSProperties }) {
  const Icon = ICONS[name] ?? Sparkles;
  return <Icon className={className} style={style} aria-hidden />;
}
