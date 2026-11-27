from carerelay.actions.handlers.approve_next_step import ApproveNextStepHandler
from carerelay.actions.handlers.capture_concern import CaptureConcernHandler
from carerelay.actions.handlers.clinic_accept import ClinicAcceptHandler
from carerelay.actions.handlers.clinic_decline import ClinicDeclineHandler
from carerelay.actions.handlers.confirm_readback import ConfirmReadbackHandler
from carerelay.actions.handlers.confirm_slot import ConfirmSlotHandler
from carerelay.actions.handlers.create_case import CreateCaseHandler
from carerelay.actions.handlers.create_referral import CreateReferralHandler
from carerelay.actions.handlers.human_handoff import HumanHandoffHandler
from carerelay.actions.handlers.reassign_owner import ReassignOwnerHandler
from carerelay.actions.handlers.record_barrier import RecordBarrierHandler
from carerelay.actions.handlers.record_consent import RecordConsentHandler
from carerelay.actions.handlers.record_no_show import RecordNoShowHandler
from carerelay.actions.handlers.record_visit_completed import RecordVisitCompletedHandler
from carerelay.actions.handlers.revoke_consent import RevokeConsentHandler
from carerelay.actions.handlers.set_callback_time import SetCallbackTimeHandler
from carerelay.actions.registry import ActionHandler


def build_handler_map() -> dict[str, ActionHandler]:
    return {
        "create_case": CreateCaseHandler(),
        "record_consent": RecordConsentHandler(),
        "revoke_consent": RevokeConsentHandler(),
        "capture_concern": CaptureConcernHandler(),
        "confirm_readback": ConfirmReadbackHandler(),
        "record_barrier": RecordBarrierHandler(),
        "set_callback_time": SetCallbackTimeHandler(),
        "approve_next_step": ApproveNextStepHandler(),
        "create_referral": CreateReferralHandler(),
        "clinic_accept": ClinicAcceptHandler(),
        "clinic_decline": ClinicDeclineHandler(),
        "confirm_slot": ConfirmSlotHandler(),
        "record_no_show": RecordNoShowHandler(),
        "reassign_owner": ReassignOwnerHandler(),
        "record_visit_completed": RecordVisitCompletedHandler(),
        "human_handoff": HumanHandoffHandler(),
    }
