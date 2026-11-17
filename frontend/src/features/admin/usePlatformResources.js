import { useCallback, useEffect, useRef, useState } from "react";

/** Platform catalogues retain last confirmed data and reject late reloads. */
export function usePlatformResources({ adminApi, accessStatus, betaStatus, setError, setPolicyMode }) {
  const [loading, setLoading] = useState(true);
  const reloadGeneration = useRef(0);
  const [resourceErrors, setResourceErrors] = useState({});
  const [colleges, setColleges] = useState([]); const [cohorts, setCohorts] = useState([]); const [subjects, setSubjects] = useState([]); const [programs, setPrograms] = useState([]); const [universities, setUniversities] = useState([]);
  const [invitations, setInvitations] = useState([]); const [betaRequests, setBetaRequests] = useState([]); const [accessRequests, setAccessRequests] = useState([]); const [accessPolicy, setAccessPolicy] = useState(null); const [versions, setVersions] = useState([]); const [contributors, setContributors] = useState([]);
  const reload = useCallback(async () => {
    const generation = ++reloadGeneration.current;
    setLoading(true); setError("");
    const tasks = [adminApi.listColleges(), adminApi.listCohorts(), adminApi.listSubjects(), adminApi.listInvitations(), adminApi.listUniversities(), adminApi.listAccessRequests(accessStatus), adminApi.listBetaAccessRequests(betaStatus), adminApi.getAccessPolicy(), adminApi.listSyllabusVersions(), adminApi.listPrograms(), adminApi.listQuestionContributors()];
    const results = await Promise.allSettled(tasks);
    if (generation !== reloadGeneration.current) return;
    const setters = [setColleges, setCohorts, setSubjects, setInvitations, setUniversities, setAccessRequests, setBetaRequests, setAccessPolicy, setVersions, setPrograms, setContributors];
    const resourceKeys = ["colleges", "cohorts", "subjects", "invitations", "universities", "accessRequests", "betaRequests", "accessPolicy", "versions", "programs", "contributors"];
    const failures = {};
    results.forEach((result, i) => {
      if (result.status === "fulfilled") {
        setters[i](i === 7 ? result.value : result.value || []);
        if (i === 7) setPolicyMode(result.value?.registration_mode || "");
      } else failures[resourceKeys[i]] = result.reason?.message || "This resource could not be loaded.";
    });
    setResourceErrors(failures);
    if (Object.keys(failures).length) setError("Some platform resources could not be loaded. Affected sections are marked unavailable; an empty list does not necessarily mean there are no records.");
    setLoading(false);
  }, [adminApi, accessStatus, betaStatus, setError, setPolicyMode]);
  useEffect(() => {
    let active = true;
    reload().catch((e) => {
      if (active) { setError(e.message); setLoading(false); }
    });
    return () => { active = false; reloadGeneration.current += 1; };
  }, [reload, setError]);

  return { loading, resourceErrors, colleges, cohorts, subjects, programs, universities, invitations, betaRequests, accessRequests, accessPolicy, versions, contributors, reload };
}
