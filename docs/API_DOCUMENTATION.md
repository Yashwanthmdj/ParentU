# API

Apps use `packages/api-client`, which wraps three things. Errors come back as short codes (`plan_limit_children`, `stale_version`) and are translated by the app.

## 1. Tables, through PostgREST

Ordinary reads and edits of records, each checked by row-level security. Lists are paged.

## 2. Database functions (`rpc`)

| Group                | Functions                                                                                                                                           |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Family               | `create_family`, `create_child`, `preview_invitation`, `accept_invitation`, `revoke_invitation`, `set_grant`, `remove_member`, `transfer_ownership` |
| Child device         | `create_child_link_code`, `redeem_child_link_code`, `check_in`, `child_set_done`                                                                    |
| Messages             | `start_conversation`, `conversation_list`, `mark_conversation`, `mute_conversation`, `message_action`                                               |
| Pickup               | `create_pickups`, `pickup_transition` (needs the version you saw)                                                                                   |
| Location             | `report_location`, `share_location`, `stop_sharing`                                                                                                 |
| Emergency            | `raise_emergency` (id from the device, safe to repeat), `respond_emergency`, `emergency_status`                                                     |
| School and documents | `confirm_circular`, `authorize_document_access`, `storage_usage`                                                                                    |
| Account              | `my_entitlements`, `my_sessions`, `revoke_session`, `set_consent`, `export_my_data`, `deletion_preview`, `register_push_token`, `remove_push_token` |
| Website, no sign-in  | `submit_public_form`, `preview_invitation`, `report_app_error`. Rate limited                                                                        |
| Staff                | `admin_overview`, `admin_list`, `admin_find_account`, `admin_action`. Role and second factor, always logged                                         |
| Server only          | `process_billing_event`, `claim_deliveries`, `finish_delivery`, `run_due_jobs`, `prepare_account_deletion`, `reserve_ai` through the AI function    |

## 3. Server functions

| Function            | Does                                                                    | Who may call                       |
| ------------------- | ----------------------------------------------------------------------- | ---------------------------------- |
| `document-finalize` | Checks the real type, size and checksum, then scans if a scanner is set | Uploader                           |
| `document-url`      | Records the access, then returns a 60-second link                       | Anyone allowed to see the document |
| `ai`                | Permission, consent, limit, cache, provider, schema check               | Signed-in person                   |
| `checkout`          | Starts a Stripe or Razorpay payment                                     | Parents and guardians              |
| `billing-webhook`   | Verifies the signature, then records the event once                     | Payment provider                   |
| `jobs`              | Push, reminders, clean-up                                               | Scheduler with `JOBS_SECRET`       |
| `account-delete`    | Erases files, records and the login                                     | The person, after confirming       |
