// Replace your existing StudioPortal.tsx with this file.
// Requires the existing ./BodyCanvas3D module, global CSS, React, and lucide-react.
// Local storage is plaintext demo persistence, not secure record storage.
// Both demo portals must receive the same storageKey to share records in one browser.
// Server authentication/authorization and /api/portal-logout remain external dependencies.
// Legal notes below are retained from the supplied code and were not revalidated.
"use client";
import React, { useState, useEffect, useRef } from "react";
import BodyCanvas3D, {
  bodyRegions,
  defaultPlacement,
  type SurfacePlacement,
} from "./BodyCanvas3D";
import {
  ArrowUpRight,
  ArrowRight,
  CalendarDays,
  LayoutDashboard,
  Users,
  MessageCircle,
  FileText,
  Sparkles,
  ChevronRight,
  Plus,
  X,
  Check,
  Clock,
  MapPin,
  ShieldCheck,
  LogOut,
  Send,
  ChevronLeft,
  Flower2,
  Menu,
  SlidersHorizontal,
} from "lucide-react";
type Appt = {
  id: string;
  name: string;
  artist: string;
  date: string;
  time: string;
  service: string;
  idea: string;
  region: string;
  size: number;
  status: "Requested" | "Confirmed" | "Declined" | "Cancelled";
  placement3D?: SurfacePlacement;
};
// Browser-only demonstration: never store real identity or health data here.
type BookingForm = {
  name: string;
  email: string;
  phone: string;
  artist: string;
  service: string;
  date: string;
  time: string;
  idea: string;
  signature: string;
  agree: boolean;
  age: boolean;
  idFile: string;
  health: string;
  reference?: string;
};
type IdentityDraft = {
  name: string;
  dob: string;
  address: string;
  method: string;
  type: string;
  expires: string;
  file: string;
};
type IdentityReview = Partial<IdentityDraft> & {
  status: "Not submitted" | "Pending review" | "Approved" | "Changes needed";
  submittedAt?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  note?: string;
};
type Intake = BookingForm & {
  id: number;
  date: string;
  retention: string;
  identitySnapshot: {
    name?: string;
    dob?: string;
    address?: string;
    reviewedAt?: string;
  } | null;
};
type Message = { by: string; text: string; time: string };
function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
