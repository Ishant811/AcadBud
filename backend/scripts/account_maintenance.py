"""Operator account deletion preview. Never runs on application startup."""
import argparse
import json
from uuid import UUID
from app.core.config import PDF_IMPORT_DIR
from app.core.database import SessionLocal
from app.services.account_lifecycle import LifecycleError, deletion_plan, purge_account, suspend_account


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("phase", choices=("preview", "suspend", "purge"), nargs="?", default="preview")
    parser.add_argument("--user-id", type=int, required=True)
    parser.add_argument("--case-id")
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--plan-sha256")
    parser.add_argument("--confirm-services-stopped", action="store_true")
    parser.add_argument("--confirm-external-clearance", action="store_true")
    args = parser.parse_args(argv)
    try:
        with SessionLocal() as db:
            plan = deletion_plan(db, args.user_id, PDF_IMPORT_DIR)
            if not args.apply:
                print(json.dumps({"mode": "preview_only", "phase": args.phase, **plan}, indent=2))
                return 0
            if args.phase == "preview" or not args.case_id or plan["plan_sha256"] != args.plan_sha256:
                raise LifecycleError("Apply needs a reviewed phase, case UUID and unchanged preview digest.")
            UUID(args.case_id)
            if args.phase == "suspend":
                suspend_account(db, args.user_id, case_id=args.case_id)
                result = {"case_id": args.case_id, "account_suspended": True, "deletion_completed": False}
            else:
                result = purge_account(db, args.user_id, PDF_IMPORT_DIR, case_id=args.case_id,
                    expected_plan=args.plan_sha256, services_stopped=args.confirm_services_stopped,
                    external_clearance=args.confirm_external_clearance)
            print(json.dumps(result, indent=2))
            return 2 if result.get("storage_cleanup_pending") else 0
    except LifecycleError as exc:
        print(json.dumps({"error": str(exc)}))
        return 2
    except Exception:
        print(json.dumps({"error": "Maintenance failed. Reconcile the case and protected database/storage state before retrying."}))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
