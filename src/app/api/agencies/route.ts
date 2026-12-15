import { AGENCIES } from "@/lib/agencies";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/agencies — the public agency directory the desk routes to.
 *
 * Contact entries are left out on purpose: in this prototype they are illustrative
 * placeholders, not the agencies' published channels, and an agent should not read
 * them out as if they were real.
 */
export async function GET() {
  return Response.json(
    {
      agencies: AGENCIES.map((agency) => ({
        id: agency.id,
        name: agency.name,
        categories: agency.categories,
        channel: agency.channel,
        slaHours: agency.slaHours,
        description: agency.description,
      })),
      note: "The desks are real Freetown institutions. Contact entries and response targets in this prototype are illustrative placeholders.",
    },
    { headers: { "cache-control": "no-store" } },
  );
}
