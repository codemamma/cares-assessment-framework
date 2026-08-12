-- Trust-to-Results table for the Article 2 mini companion
CREATE TABLE public.trust_results (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NULL,
  email text NOT NULL,
  trust_score integer NULL,
  accountability_style text NULL,
  innovation_score integer NULL,
  culture_state text NULL,
  primary_gap text NOT NULL DEFAULT '',
  cares_cta_clicked boolean NOT NULL DEFAULT false,
  email_sent boolean NOT NULL DEFAULT false,
  article_source text NOT NULL DEFAULT 'article-2-psych-safety',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT trust_results_pkey PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS trust_results_email_idx
  ON public.trust_results USING btree (email);

CREATE INDEX IF NOT EXISTS trust_results_primary_gap_idx
  ON public.trust_results USING btree (primary_gap);

-- Enable Row Level Security
ALTER TABLE public.trust_results ENABLE ROW LEVEL SECURITY;

-- Dashboard access: authenticated users can read all rows
CREATE POLICY "trust_results_select_authenticated"
  ON public.trust_results
  FOR SELECT
  TO authenticated
  USING (true);

-- Public submission: anonymous users can insert
CREATE POLICY "trust_results_insert_anon"
  ON public.trust_results
  FOR INSERT
  TO anon
  WITH CHECK (true);
