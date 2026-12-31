from backend.tts_text import faithful_rewrite, without_leading_pause

Q = ("Henüz herhangi bir veritabanı kuralına veya çözüme girmeden düşünelim: Birbirinden habersiz bu iki işlemi "
     "siz yönetiyor olsaydınız, böyle bir karışıklığı önlemek için nasıl bir mantık kurardınız?")


def test_a_rewrite_that_answers_the_question_is_not_used():
    assert faithful_rewrite(Q, "[short pause] Soru yok. Mantık yok.") == Q


def test_a_rewrite_that_says_nothing_is_not_used():
    q = "Peki bu iki işlem birbirini ezmeden önce, siz olsaydınız bu karışıklığı nasıl önlerdiniz?"
    assert faithful_rewrite(q, "[short pause]") == q
    assert faithful_rewrite(q, "") == q


def test_a_performed_rewrite_is_kept():
    q = "Peki bu adımlar kontrolsüzce iç içe geçerse tam olarak ne bozulur, pratikte sonuç ne olur?"
    p = "[short pause] Peki bu adımlar kontrolsüzce iç içe geçerse tam olarak ne bozulur, pratikte sonuç ne olur? [medium pause]"
    assert faithful_rewrite(q, p) == p


def test_a_quiz_question_must_be_read_not_answered():
    q = ("Question. Which anomaly lets a second writer overwrite the first one's change?\n\n"
         "Option A: Lost update.\nOption B: Phantom read.\nOption C: Dirty read.")
    assert faithful_rewrite(q, "It's option A, the lost update.") == q
    read = ("Question! Which anomaly lets a second writer overwrite the first one's change? "
            "Option A: lost update. Option B: phantom read. Option C: dirty read.")
    assert faithful_rewrite(q, read) == read


def test_math_is_said_in_words_and_does_not_count():
    q = r"The angle $\theta = \pi/2$ makes the vectors orthogonal, so their dot product is zero."
    p = "The angle theta equals pi over two makes the vectors orthogonal, so their dot product is zero."
    assert faithful_rewrite(q, p) == p


def test_a_short_text_is_only_refused_when_nothing_is_said():
    assert faithful_rewrite("Correct.", "Correct!") == "Correct!"
    assert faithful_rewrite("Not quite.", "[sigh]") == "Not quite."


def test_a_rewrite_that_lists_the_answers_is_not_used():
    q = "Bu kirli okuma (dirty read) anomalisini engellemek için gereken en düşük standart SQL izolasyon seviyesi hangisidir?"
    p = "[short pause] Read isolation levels: read uncommitted, read committed, repeatable read, serializable."
    assert faithful_rewrite(q, p) == q


def test_no_pause_is_directed_before_the_first_word():
    assert without_leading_pause("[short pause] Merhaba. [medium pause] Devam.") == "Merhaba. [medium pause] Devam."
    assert without_leading_pause(" [medium pause][Short Pause]\nMerhaba.") == "Merhaba."
    assert without_leading_pause("[warmly] Merhaba.") == "[warmly] Merhaba."
