# 091: a case with no PM is not on a PM's targets

**Asked (2026-12-24):** a team leader's Targets showed him ahead overall, the
admin's view of the same PMs showed a deficit. "The no pm should not appear
to any one and should not count toward any one."

**Found.** Signed in as the leader (read only): 176 lines, target 44,506,071,
achieved 44,675,968, +169,898. Of these, 171 lines are the four PMs of the
team (−415,338, the same lines and figures the admin reads) and 5 are open
cases with no PM in the team's zones: no target, 585,236 achieved. Nothing
else differs.

**Change.** `hasPm` (targets/progress.ts): the Targets page of a project
manager / team leader leaves out the lines with no PM, targets and "progress
with no target" alike. The admin and viewers keep them: they are the
company's progress toward the requirement.

**Not changed.** The cases list still shows the team those cases (to pick
up), and its totals row adds what is listed.

**Checked.** Test copy, a PM whose team's zone holds 60 running cases with no
PM and 3,856,272 of progress: achieved 6,820,256 before, 2,963,984 after; the
admin's figures unchanged.
