# Kavach frontend changes

## Included
- Users > Add user: phone input accepts digits only (maximum 10); submission requires exactly 10 digits.
- Users > Edit user: phone input accepts digits only (maximum 10); submission requires exactly 10 digits.
- Data Principals > Edit: added an active Organisation Unit / Branch selector. The selected `orgUnitId` is included in the Data Principal update request. The selector is intentionally in Data Principals, not Users, because it changes the Data Principal record's branch assignment.

## Backend dependency for Data Principal branch reassignment
The supplied backend currently does not persist this field:
- `DTOs/DataPrincipalDto.cs` has no `OrgUnitId` property.
- `Services/DataPrincipalService.cs` `UpdateDataPrincipalAsync` does not validate or assign `dp.OrgUnitId`.
- `DTOs/DataPrincipalListDto.cs` does not return `OrgUnitId` / `OrgUnitName`, so the frontend cannot preselect and display the current assignment.

Therefore, the frontend sends `orgUnitId` when a new unit is selected, but the current backend ignores the unknown field. Backend support is required before branch reassignment will be saved. The UI includes an explanatory note to avoid implying otherwise.

## Verification
Source changes were reviewed. A production build/lint could not be completed in this environment because `npm ci` did not finish before the execution timeout (dependency installation did not complete).
