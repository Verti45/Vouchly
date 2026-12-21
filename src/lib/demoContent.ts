import type { SharedContentItem } from "@/lib/vouchlySync";

export interface DemoFeedItem extends SharedContentItem {
  media_type: "video" | "image" | "website";
  media_url: string;
  media_urls?: string[];
  music_url?: string;
  music_title?: string;
  music_start_time?: number;
  poster_url?: string;
  version_number: number;
  previous_feedback?: string;
  last_feedback?: string;
  brand_name?: string;
  read_time?: string;
  blog_excerpt?: string[];
}

export const DEFAULT_DEMO_CONTENT: DemoFeedItem[] = [
  {
    id: "approved-dec-7",
    client_id: "client-1",
    title: "Holiday Gift Guide — Glow Essentials",
    caption:
      "Curated skincare gift sets wrapped and ready for the holiday season. Limited stock available online now.",
    platform: "instagram",
    planned_post_date: "2026-12-07",
    status: "approved",
    current_version_id: "ver-a7",
    created_by: "agency-user",
    created_at: "2026-12-07T08:00:00.000Z",
    updated_at: "2026-12-07T08:00:00.000Z",
    media_type: "image",
    media_url:
      "https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=900&q=80",
    version_number: 1,
    brand_name: "glowlab.ph",
  },
  {
    id: "approved-dec-8",
    client_id: "client-1",
    title: "Hydration Carousel — 5 Skincare Tips",
    caption:
      "Swipeable educational carousel for Instagram. Clean skincare routine tips to lock in glow before winter hits.",
    platform: "instagram",
    planned_post_date: "2026-12-08",
    status: "approved",
    current_version_id: "ver-a8",
    created_by: "agency-user",
    created_at: "2026-12-07T08:00:00.000Z",
    updated_at: "2026-12-07T08:00:00.000Z",
    media_type: "image",
    media_url:
      "https://images.unsplash.com/photo-1608248597279-f99d160bfcbc?auto=format&fit=crop&w=900&q=80",
    version_number: 1,
    brand_name: "glowlab.ph",
  },
  {
    id: "approved-dec-9",
    client_id: "client-1",
    title: "How to Build a 3-Step Evening Barrier Routine",
    caption:
      "Editorial blog breakdown on repairing dry skin overnight with ceramides, niacinamide, and gentle cleansers.",
    platform: "blog",
    planned_post_date: "2026-12-09",
    status: "approved",
    current_version_id: "ver-a9",
    created_by: "agency-user",
    created_at: "2026-12-07T08:00:00.000Z",
    updated_at: "2026-12-07T08:00:00.000Z",
    media_type: "image",
    media_url:
      "https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=900&q=80",
    version_number: 1,
    brand_name: "glowlab.com/blog",
    read_time: "5 min read",
  },
  {
    id: "approved-dec-10",
    client_id: "client-1",
    title: "Q4 Packaging Refresh — Studio Drop",
    caption:
      "We just unveiled our Q4 packaging refresh — built with 100% recyclable glass and a cleaner minimalist silhouette.",
    platform: "instagram",
    planned_post_date: "2026-12-10",
    status: "approved",
    current_version_id: "ver-a10",
    created_by: "agency-user",
    created_at: "2026-12-07T08:00:00.000Z",
    updated_at: "2026-12-07T08:00:00.000Z",
    media_type: "image",
    media_url:
      "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=900&q=80",
    version_number: 2,
    brand_name: "glowlab.ph",
  },
  {
    id: "approved-dec-11",
    client_id: "client-1",
    title: "Friday Skin Check — Dewy SPF Drops",
    caption:
      "Zero white cast, pure daily radiance. Our new weightless SPF 50 drops are finally back in stock this Friday!",
    platform: "instagram",
    planned_post_date: "2026-12-11",
    status: "approved",
    current_version_id: "ver-a11",
    created_by: "agency-user",
    created_at: "2026-12-07T08:00:00.000Z",
    updated_at: "2026-12-07T08:00:00.000Z",
    media_type: "image",
    media_url:
      "https://images.unsplash.com/photo-1612817288484-6f916006741a?auto=format&fit=crop&w=900&q=80",
    version_number: 1,
    brand_name: "glowlab.ph",
  },
  {
    id: "preview-1",
    client_id: "client-1",
    title: "Hydration Carousel — 5 Skincare Tips",
    caption:
      "Swipeable educational carousel for Instagram. Clean skincare routine tips to lock in glow before winter hits — tap to see the full caption and links.",
    platform: "instagram",
    planned_post_date: "2026-12-12",
    status: "pending",
    current_version_id: "ver-1",
    created_by: "agency-user",
    created_at: "2026-12-07T08:00:00.000Z",
    updated_at: "2026-12-07T08:00:00.000Z",
    media_type: "image",
    media_url:
      "https://images.unsplash.com/photo-1608248597279-f99d160bfcbc?auto=format&fit=crop&w=900&q=80",
    version_number: 1,
    brand_name: "glowlab.ph",
  },
  {
    id: "preview-2",
    client_id: "client-1",
    title: "Q4 Packaging Refresh — Studio Drop",
    caption:
      "We just unveiled our Q4 packaging refresh — built with 100% recyclable glass and a cleaner minimalist silhouette. Proud of the team behind this launch!",
    platform: "instagram",
    planned_post_date: "2026-12-13",
    status: "resubmitted",
    current_version_id: "ver-2",
    created_by: "agency-user",
    created_at: "2026-12-07T08:00:00.000Z",
    updated_at: "2026-12-07T08:00:00.000Z",
    media_type: "image",
    media_url:
      "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=900&q=80",
    version_number: 2,
    brand_name: "glowlab.ph",
    previous_feedback:
      "v1 feedback: Brighten the product lighting and shorten the opening line.",
  },
  {
    id: "preview-4",
    client_id: "client-1",
    title: "Morning Glow Routine — Serum Flatlay",
    caption:
      "Three drops of Vitamin C before SPF is all it takes for glass skin all day. Tag someone who needs this morning reminder!",
    platform: "instagram",
    planned_post_date: "2026-12-14",
    status: "pending",
    current_version_id: "ver-4",
    created_by: "agency-user",
    created_at: "2026-12-07T08:00:00.000Z",
    updated_at: "2026-12-07T08:00:00.000Z",
    media_type: "image",
    media_url:
      "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=900&q=80",
    version_number: 1,
    brand_name: "glowlab.ph",
  },
  {
    id: "preview-3",
    client_id: "client-1",
    title: "5 Winter Hydration Myths Every Skincare Routine Should Drop",
    caption:
      "Long-form SEO blog post covering 5 winter hydration myths + product links for the website. Ready for final copy and hero image approval.",
    platform: "blog",
    planned_post_date: "2026-12-15",
    status: "pending",
    current_version_id: "ver-3",
    created_by: "agency-user",
    created_at: "2026-12-07T08:00:00.000Z",
    updated_at: "2026-12-07T08:00:00.000Z",
    media_type: "image",
    media_url:
      "https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=900&q=80",
    version_number: 1,
    brand_name: "glowlab.com/blog",
    read_time: "4 min read",
    blog_excerpt: [
      "Cold air strips moisture faster than most people realize — and heavier creams alone aren't always the answer.",
      "1. Layering a humectant serum on damp skin locks in 2x more hydration before you seal it with moisturizer.",
      "2. Skipping SPF in winter still exposes your skin barrier to UVA rays that accelerate dryness.",
    ],
  },
];
