import { NextResponse } from "next/server";
import { db } from "@/lib/firebase";
import {
  collection,
  getDocs,
  setDoc,
  doc,
  deleteDoc,
  query,
  where,
} from "firebase/firestore";
import { QuizResult } from "@/lib/quiz-types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// GET: Retrieve all candidate results or check single user attempt
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId");

    if (!db) {
      return NextResponse.json({
        success: true,
        results: [],
        hasSubmitted: false,
      });
    }

    // Check specific user attempt
    if (userId) {
      const q = query(
        collection(db, "quiz_results"),
        where("userId", "==", userId)
      );
      const snap = await getDocs(q);
      let hasSubmitted = false;
      snap.forEach((d) => {
        const item = d.data() as QuizResult;
        if (item && item.isFinalSubmitted !== false) {
          hasSubmitted = true;
        }
      });

      return NextResponse.json(
        { success: true, hasSubmitted },
        { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
      );
    }

    // Retrieve all results for Leaderboard
    const snap = await getDocs(collection(db, "quiz_results"));
    const results: QuizResult[] = [];

    snap.forEach((d) => {
      const data = d.data() as QuizResult;
      // Deduplicate by userId
      if (data && data.userId && !results.some((r) => r.userId === data.userId)) {
        results.push(data);
      }
    });

    // Sort by Total Score DESC, then least duration/time taken ASC, then early submission time ASC
    results.sort((a, b) => {
      if (b.totalScore !== a.totalScore) {
        return b.totalScore - a.totalScore;
      }
      const durA = a.durationSeconds ?? (a.startedAt ? Math.round((new Date(a.submittedAt).getTime() - new Date(a.startedAt).getTime()) / 1000) : 999999);
      const durB = b.durationSeconds ?? (b.startedAt ? Math.round((new Date(b.submittedAt).getTime() - new Date(b.startedAt).getTime()) / 1000) : 999999);
      if (durA !== durB) return durA - durB;
      return (
        new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime()
      );
    });

    return NextResponse.json(
      { success: true, results },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  } catch (err: any) {
    console.error("GET /api/quiz/results error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to load results from Firestore" },
      { status: 500 }
    );
  }
}

// POST: Save individual candidate result to Firestore
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const result: QuizResult = body.result || body;

    if (!result || !result.userId) {
      return NextResponse.json(
        { success: false, error: "Invalid result payload" },
        { status: 400 }
      );
    }

    if (db) {
      const docId = result.id || `res-${result.userId}`;
      await setDoc(doc(db, "quiz_results", docId), result, { merge: true });
    }

    return NextResponse.json({ success: true, id: result.id });
  } catch (err: any) {
    console.error("POST /api/quiz/results error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to save result to Firestore" },
      { status: 500 }
    );
  }
}

// DELETE: Clear all quiz results (Admin only)
export async function DELETE() {
  try {
    if (db) {
      const snap = await getDocs(collection(db, "quiz_results"));
      const deletions = snap.docs.map((d) => deleteDoc(d.ref));
      await Promise.all(deletions);
    }
    return NextResponse.json({ success: true, message: "All quiz results cleared" });
  } catch (err: any) {
    console.error("DELETE /api/quiz/results error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to clear results" },
      { status: 500 }
    );
  }
}
