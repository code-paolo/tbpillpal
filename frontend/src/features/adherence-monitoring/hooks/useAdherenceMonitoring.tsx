import React, { useEffect, useState } from "react";
import { format } from "date-fns";

const useAdherenceMonitoring = () => {
  const [intakesForReview, setIntakesForReview] = useState([]);
  const [isLoadingIntakes, setIsLoadingIntakes] = useState(true);
  const [intakesError, setIntakesError] = useState(null);
  const [updateIntakeStatus, setUpdateIntakeStatus] = useState(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [refetchIntakesForReview, setRefetchIntakesForReview] = useState(false);
  const [pendingIntakes, setPendingIntakes] = useState([]);
  const [isLoadingPendingIntakes, setIsLoadingPendingIntakes] = useState(true);
  const [pendingIntakesError, setPendingIntakesError] = useState(null);
  const [completedIntakes, setCompletedIntakes] = useState([]);
  const [isLoadingCompletedIntakes, setIsLoadingCompletedIntakes] =
    useState(true);
  const [completedIntakesError, setCompletedIntakesError] = useState(null);
  const [refetchPendingIntakes, setRefetchPendingIntakes] = useState(false);
  const [refetchCompletedIntakes, setRefetchCompletedIntakes] = useState(false);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [filterDate, setFilterDate] = useState(new Date());

  const fetchIntakes = async () => {
    try {
      setIsLoadingIntakes(true);
      setIsLoadingPendingIntakes(true);
      setIsLoadingCompletedIntakes(true);

      // Fetch intakes for review
      const response = await fetch("/api/intakes/for-review");
      const data = await response.json();
      setIntakesForReview(data);

      // Fetch pending intakes
      const pendingResponse = await fetch("/api/intakes/pending");
      const pendingData = await pendingResponse.json();
      setPendingIntakes(pendingData);

      // Fetch completed intakes
      const completedResponse = await fetch("/api/intakes/completed");
      const completedData = await completedResponse.json();
      setCompletedIntakes(completedData);

      setIsLoadingIntakes(false);
      setIsLoadingPendingIntakes(false);
      setIsLoadingCompletedIntakes(false);
    } catch (error) {
      setIntakesError(error);
      setIsLoadingIntakes(false);
      setIsLoadingPendingIntakes(false);
      setIsLoadingCompletedIntakes(false);
    }
  };

  const updateIntakeStatusHandler = async (intakeId, status) => {
    try {
      setIsUpdatingStatus(true);
      const response = await fetch(`/api/intakes/${intakeId}/status`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status }),
      });
      if (response.ok) {
        setUpdateIntakeStatus(status);
        await fetchIntakes();
      }
    } catch (error) {
      setIntakesError(error);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const refetchIntakesForReviewHandler = async () => {
    try {
      setRefetchIntakesForReview(true);
      await fetchIntakes();
    } finally {
      setRefetchIntakesForReview(false);
    }
  };

  const refetchPendingIntakesHandler = async () => {
    try {
      setRefetchPendingIntakes(true);
      await fetchIntakes();
    } finally {
      setRefetchPendingIntakes(false);
    }
  };

  const refetchCompletedIntakesHandler = async () => {
    try {
      setRefetchCompletedIntakes(true);
      await fetchIntakes();
    } finally {
      setRefetchCompletedIntakes(false);
    }
  };

  useEffect(() => {
    if (
      !isLoadingIntakes &&
      !isLoadingPendingIntakes &&
      !isLoadingCompletedIntakes
    ) {
      console.log(
        `[useAdherenceMonitoring] Data loaded for ${format(
          filterDate,
          "yyyy-MM-dd"
        )}:`,
        {
          forReview: intakesForReview.length,
          pending: pendingIntakes.length,
          completed: completedIntakes.length,
        }
      );
    }
  }, [
    isLoadingIntakes,
    isLoadingPendingIntakes,
    isLoadingCompletedIntakes,
    intakesForReview,
    pendingIntakes,
    completedIntakes,
    filterDate,
  ]);

  return {
    intakesForReview,
    isLoadingIntakes,
    intakesError,
    updateIntakeStatus: updateIntakeStatusHandler,
    isUpdatingStatus,
    refetchIntakesForReview: refetchIntakesForReviewHandler,
    pendingIntakes,
    isLoadingPendingIntakes,
    pendingIntakesError,
    completedIntakes,
    isLoadingCompletedIntakes,
    completedIntakesError,
    refetchPendingIntakes: refetchPendingIntakesHandler,
    refetchCompletedIntakes: refetchCompletedIntakesHandler,
    currentUserId,
    setCurrentUserId,
  };
};

export default useAdherenceMonitoring;
