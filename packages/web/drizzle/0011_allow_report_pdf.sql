-- PDF exports use the same private bucket as inspection photos.
UPDATE storage.buckets
SET allowed_mime_types = array_append(allowed_mime_types, 'application/pdf')
WHERE id = 'inspection-media'
  AND allowed_mime_types IS NOT NULL
  AND NOT ('application/pdf' = ANY(allowed_mime_types));
