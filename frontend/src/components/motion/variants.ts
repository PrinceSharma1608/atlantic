import type { Transition, Variants } from "framer-motion";

/** Shared spring curve mandated across MUJ ATLANTIC. */
export const spring: Transition = {
  type: "spring",
  stiffness: 100,
  damping: 20,
};

/** Snappier spring for tactile micro-interactions. */
export const tapSpring: Transition = {
  type: "spring",
  stiffness: 300,
  damping: 24,
};

export const staggerContainer: Variants = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.03,
      delayChildren: 0.02,
    },
  },
};

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: {
    opacity: 1,
    y: 0,
    transition: spring,
  },
  exit: {
    opacity: 0,
    y: 4,
    transition: { duration: 0.15 },
  },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  show: {
    opacity: 1,
    scale: 1,
    transition: spring,
  },
  exit: {
    opacity: 0,
    scale: 0.96,
    transition: { duration: 0.14 },
  },
};

export const slideInRight: Variants = {
  hidden: { opacity: 0, x: 24 },
  show: {
    opacity: 1,
    x: 0,
    transition: spring,
  },
  exit: {
    opacity: 0,
    x: 24,
    transition: { duration: 0.16 },
  },
};

export const slideUp: Variants = {
  hidden: { opacity: 0, y: "100%" },
  show: {
    opacity: 1,
    y: 0,
    transition: spring,
  },
  exit: {
    opacity: 0,
    y: "100%",
    transition: { duration: 0.18 },
  },
};

export const interactiveHover = { y: -2, transition: tapSpring };
export const interactiveTap = { scale: 0.97, transition: tapSpring };
