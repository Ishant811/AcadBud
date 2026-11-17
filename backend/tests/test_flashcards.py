import unittest
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select

from fixtures.revision import RevisionFixture
from app.models import Flashcard, FlashcardReview, StudentSubjectEnrollment, User
from app.routers.flashcards import CardCreate, CardUpdate, ReviewBody, create_card, delete_card, list_cards, review_card, update_card


class FlashcardApiTests(RevisionFixture, unittest.TestCase):
    def test_revoked_topic_access_blocks_updates_and_reviews_but_allows_owned_deletion(self):
        card = create_card(CardCreate(topic_id=self.topic.id, front="Prompt", back="Answer"), self.user, self.db)
        self.db.scalars(select(StudentSubjectEnrollment)).one().is_active = False
        self.db.commit()
        self.assertEqual(list_cards(self.topic.id, self.user, self.db)["items"], [])
        for operation in (
            lambda: update_card(card["id"], CardUpdate(front="Changed", back="Changed"), self.user, self.db),
            lambda: review_card(card["id"], ReviewBody(rating="again", request_id=UUID("3dd5b511-c8ac-4d88-a1a4-4597496c0c0b")), self.user, self.db),
        ):
            with self.assertRaises(HTTPException) as denied:
                operation()
            self.assertEqual(denied.exception.status_code, 404)
        self.assertEqual(self.db.get(Flashcard, card["id"]).front, "Prompt")
        self.assertEqual(self.db.scalars(select(FlashcardReview)).all(), [])
        delete_card(card["id"], self.user, self.db)
        self.assertIsNone(self.db.get(Flashcard, card["id"]))

    def test_private_card_lifecycle_and_review_schedule(self):
        card = create_card(CardCreate(topic_id=self.topic.id, front="Define a function", back="A relation mapping inputs to outputs."), self.user, self.db)
        self.assertEqual(card["front"], "Define a function")
        listing = list_cards(self.topic.id, self.user, self.db)
        self.assertEqual(len(listing["items"]), 1)
        self.assertEqual(listing["due_count"], 1)
        updated = update_card(card["id"], CardUpdate(front="Define function", back="A mapping."), self.user, self.db)
        self.assertEqual(updated["front"], "Define function")
        result = review_card(card["id"], ReviewBody(rating="got_it", request_id=UUID("7d696845-69a6-4e31-9c29-56ec5a946730")), self.user, self.db)
        self.assertEqual(result["interval_days"], 2)
        self.assertEqual(self.db.scalars(select(FlashcardReview)).one().rating, "got_it")
        other = User(email="other@example.test", password_hash="x")
        self.db.add(other); self.db.commit()
        with self.assertRaises(HTTPException) as denied:
            review_card(card["id"], ReviewBody(rating="again", request_id=UUID("0dfc890c-a1c2-4a11-8647-8e18d7386d8c")), other, self.db)
        self.assertEqual(denied.exception.status_code, 404)
        delete_card(card["id"], self.user, self.db)
        self.assertIsNone(self.db.get(Flashcard, card["id"]))

    def test_review_retry_with_same_request_id_does_not_advance_schedule_twice(self):
        card = create_card(CardCreate(topic_id=self.topic.id, front="Prompt", back="Answer"), self.user, self.db)
        request_id = UUID("96fcab44-19b8-4aeb-82a7-f3e2547fe1f7")
        body = ReviewBody(rating="got_it", request_id=request_id)

        first = review_card(card["id"], body, self.user, self.db)
        retry = review_card(card["id"], body, self.user, self.db)

        self.assertEqual(retry, first)
        self.assertEqual(self.db.get(Flashcard, card["id"]).interval_days, 2)
        self.assertEqual(len(self.db.scalars(select(FlashcardReview)).all()), 1)

    def test_review_request_id_cannot_be_reused_for_a_different_rating(self):
        card = create_card(CardCreate(topic_id=self.topic.id, front="Prompt", back="Answer"), self.user, self.db)
        request_id = UUID("0c0bc468-b76a-4686-bfbf-5ee2566f087e")
        review_card(card["id"], ReviewBody(rating="got_it", request_id=request_id), self.user, self.db)

        with self.assertRaises(HTTPException) as conflict:
            review_card(card["id"], ReviewBody(rating="again", request_id=request_id), self.user, self.db)

        self.assertEqual(conflict.exception.status_code, 409)
        self.assertEqual(self.db.get(Flashcard, card["id"]).interval_days, 2)
        self.assertEqual(len(self.db.scalars(select(FlashcardReview)).all()), 1)

    def test_new_review_is_rejected_until_the_card_is_due(self):
        card = create_card(CardCreate(topic_id=self.topic.id, front="Prompt", back="Answer"), self.user, self.db)
        review_card(
            card["id"],
            ReviewBody(rating="got_it", request_id=UUID("15c6f265-b65b-4db6-8bd1-9f9e5fc9708d")),
            self.user,
            self.db,
        )

        with self.assertRaises(HTTPException) as not_due:
            review_card(
                card["id"],
                ReviewBody(rating="got_it", request_id=UUID("1b784650-8cfb-4df6-97d5-6a97d4d36a15")),
                self.user,
                self.db,
            )

        self.assertEqual(not_due.exception.status_code, 409)
        self.assertEqual(self.db.get(Flashcard, card["id"]).interval_days, 2)
        self.assertEqual(len(self.db.scalars(select(FlashcardReview)).all()), 1)


if __name__ == "__main__":
    unittest.main()
