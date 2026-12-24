import { Suspense } from "react";
import { Trips } from "@/components/trips/Trips";

export const metadata = { title: "My trips · Travel Book" };

export default function TripsPage() {
  return (
    <Suspense>
      <Trips />
    </Suspense>
  );
}
