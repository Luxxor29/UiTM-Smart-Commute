// Faculty pictures: Font Awesome icon names, used by the settings cards and the admin form.
// Firestore keeps only the name, e.g. FacultyIcon: "fa-flask".

// Starting icon and colour for the faculties we know
const FACULTY_ICONS = {
  FSKM: ['fa-laptop-code', 'bg-purple-700'], FSG: ['fa-flask', 'bg-teal-600'],
  FKA: ['fa-building-columns', 'bg-blue-600'], FKE: ['fa-bolt', 'bg-amber-500'],
  FKK: ['fa-atom', 'bg-orange-600'], FP: ['fa-capsules', 'bg-rose-500'],
  FSR: ['fa-dumbbell', 'bg-emerald-600'], FAB: ['fa-compass-drafting', 'bg-indigo-600'],
  FKPM: ['fa-newspaper', 'bg-purple-600'], FSSR: ['fa-palette', 'bg-pink-600'],
  FUU: ['fa-scale-balanced', 'bg-slate-700']
};
const DEFAULT_ICON = ['fa-graduation-cap', 'bg-purple-700'];

// What the admin can pick from. Add more names from fontawesome.com/icons (free, solid).
const ICON_CHOICES = [
  'fa-graduation-cap', 'fa-laptop-code', 'fa-flask', 'fa-building-columns', 'fa-bolt', 'fa-atom',
  'fa-capsules', 'fa-dumbbell', 'fa-compass-drafting', 'fa-newspaper', 'fa-palette', 'fa-scale-balanced',
  'fa-book', 'fa-calculator', 'fa-chart-line', 'fa-briefcase', 'fa-stethoscope', 'fa-tooth',
  'fa-gears', 'fa-leaf', 'fa-music', 'fa-film', 'fa-hotel', 'fa-language'
];

// Gives [icon, colour]. An icon saved by the admin wins over the starting one.
function facultyIcon(code, savedIcon) {
  const [icon, colour] = FACULTY_ICONS[code] ?? DEFAULT_ICON;
  return [savedIcon || icon, colour];
}
