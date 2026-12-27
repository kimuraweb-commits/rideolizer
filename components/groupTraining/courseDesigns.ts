import {
  drawCourseBackground as drawTuscanBackground,
  drawCourseForeground as drawTuscanForeground,
  type CourseFrame,
} from './tuscanCourse';
import { drawThemedBackground, drawThemedForeground, type ThemedDesign } from './themedCourses';
import { preloadCourseAssets } from './courseAssets';
import { beginCourseWorld, preloadCourseLayout } from './courseLayout';

export type { CourseFrame };

export type CourseDesignId = 'tuscan' | ThemedDesign;

export const COURSE_DESIGNS: Array<{ id: CourseDesignId; label: string; terrain: string }> = [
  { id: 'tuscan', label: 'Toszkán', terrain: 'Dombos' },
  { id: 'forest', label: 'Erdő', terrain: 'Hegyes' },
  { id: 'coast', label: 'Tengerpart', terrain: 'Kis emelkedő, főleg sík' },
  { id: 'velodrome', label: 'Velodrom', terrain: 'Sík' },
  { id: 'cyclocross', label: 'Cyclocross', terrain: 'Folyamatosan változó' },
  { id: 'classics', label: 'Klasszikusok', terrain: 'Macskakő, rövid meredekek' },
];

export function isCourseDesignId(value: string | null | undefined): value is CourseDesignId {
  return COURSE_DESIGNS.some((design) => design.id === value);
}

const STORE_KEY = 'rideolizer_course_design';

export function readCourseDesign(): CourseDesignId {
  try {
    const value = localStorage.getItem(STORE_KEY);
    if (COURSE_DESIGNS.some((design) => design.id === value)) return value as CourseDesignId;
  } catch {
    /* localStorage may be unavailable */
  }
  return 'tuscan';
}

export function saveCourseDesign(id: CourseDesignId) {
  try {
    localStorage.setItem(STORE_KEY, id);
  } catch {
    /* localStorage may be unavailable */
  }
}

export function courseIsFlat(design: CourseDesignId): boolean {
  return design === 'velodrome';
}

export function drawCourseBackground(fr: CourseFrame, design: CourseDesignId = 'tuscan') {
  void preloadCourseAssets();
  void preloadCourseLayout();
  beginCourseWorld(design, fr.h);
  if (design === 'tuscan') {
    drawTuscanBackground(fr);
    return;
  }
  drawThemedBackground(fr, design);
}

export function drawCourseForeground(fr: CourseFrame, design: CourseDesignId = 'tuscan') {
  if (design === 'tuscan') {
    drawTuscanForeground(fr);
    return;
  }
  drawThemedForeground(fr, design);
}
