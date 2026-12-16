-- Do not cascade evidence on property removal. NOT VALID avoids a locking
-- historical table scan; PostgreSQL enforces these rules for new writes and
-- for deletion of referenced properties as soon as the constraints exist.
SET LOCAL lock_timeout = '2s';
ALTER TABLE public.reports
  ADD CONSTRAINT reports_property_guard_fk FOREIGN KEY (property_id)
  REFERENCES public.properties(id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE public.photos
  ADD CONSTRAINT photos_property_guard_fk FOREIGN KEY (property_id)
  REFERENCES public.properties(id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE public.scheduled_inspections
  ADD CONSTRAINT scheduled_property_guard_fk FOREIGN KEY (property_id)
  REFERENCES public.properties(id) ON DELETE RESTRICT NOT VALID;
