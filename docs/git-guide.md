# Git بالعربي المبسّط — Git Guide

الدليل ده مش شرح كامل لـGit. ده أقل حاجة تحتاجها عشان تشتغل بأمان من غير ما تخسر شغل حد.

## الفكرة في سطرين

- **Git** بيسجّل صورة من المشروع في كل مرة تحفظ فيها (كوميت)، فتقدر ترجع لأي صورة قديمة.
- **الفرع (branch)** نسخة من الشغل بتشتغل فيها لوحدك، وبعد ما تخلص بتدمجها في الأصل.

الفروع المستخدمة هنا:

| الفرع                     | إيه ده                                                               |
| ------------------------- | -------------------------------------------------------------------- |
| `main`                    | النسخة اللي بتتعرض على الناس. **دايماً شغالة.** مفيش شغل مباشر عليها. |
| `develop`                 | مكان تجميع الشغل الجديد قبل ما يدخل `main`.                          |
| `feat/…` `fix/…` `docs/…` | فرع لكل مهمة، بيتحذف بعد الدمج.                                      |

---

## ١) أول مرة على الجهاز

```bash
git config --global user.name "اسمك"
git config --global user.email "you@example.com"
```

## ٢) تشوف إيه اللي حصل

```bash
git status          # إيه اللي اتغيّر ولسه مش محفوظ
git log --oneline   # آخر الكوميتات (كل سطر كوميت)
git diff            # التغييرات بالتفصيل، سطر بسطر
```

## ٣) تبدأ شغل جديد (الطريقة الصح)

```bash
git switch main        # روح على الفرع الأساسي
git pull               # هات آخر نسخة من GitHub
git switch -c feat/case-filter   # اعمل فرع جديد للمهمة
```

من هنا وانت شغال في فرعك، ومفيش حد بيتأثر.

## ٤) تحفظ شغلك (commit)

```bash
git status                      # شوف الملفات اللي اتغيّرت
git add path/to/file.tsx        # حدّد الملف (أو: git add -A لكل حاجة)
git commit -m "feat(cases): add a filter for archived cases"
```

### شكل رسالة الكوميت

```
نوع(المكان): وصف قصير بالمصري أو الإنجليزي

feat      ميزة جديدة
fix       إصلاح خطأ
docs      توثيق
style     تنسيق من غير تغيير سلوك
refactor  إعادة تنظيم من غير ميزة ولا إصلاح
chore     صيانة (مكتبات، إعدادات، سكربتات)
test      اختبارات
```

أمثلة:

```
feat(login): remember the last username
fix(finance): stop rounding fees to the nearest pound
docs(readme): explain how to change the gold colour
chore(deps): bump next to 15.5.4
```

**كوميت صغير لكل فكرة.** الكوميت اللي فيه ١٥ ملف و٥ مواضيع مستحيل يتراجع عنه لو ظهرت مشكلة.

## ٥) ترفع شغلك (push)

```bash
git push -u origin feat/case-filter    # أول مرة (بتربط الفرع)
git push                                # بعد كده
```

## ٦) تدمج شغلك في `main`

### الطريقة الآمنة: Pull Request

1. افتح GitHub، هتلاقي زرار **Compare & pull request**.
2. اكتب في الوصف: إيه اللي اتغيّر، وليه، وإزاي يتراجع.
3. اطلب مراجعة من زميل (لو موجود).
4. لما الفحص التلقائي يبقى أخضر والمراجعة تتم، اضغط **Merge**.

### الطريقة المحلية (لو شغال لوحدك)

```bash
git switch main
git pull
git merge --no-ff feat/case-filter
npm run build        # اتأكد إنه لسه بيبني
git push origin main
```

## ٧) تحل تعارض (conflict)

التعارض بيحصل لما حدين يعدّلوا نفس السطر. Git بيحط علامات في الملف:

```
<<<<<<< HEAD
السطر بتاعك
=======
السطر التاني
>>>>>>> feat/case-filter
```

1. افتح الملف، اختار السطر الصح (أو اكتب النسخة النهائية).
2. امسح علامات `<<<<<<<` و`=======` و`>>>>>>>`.
3. `git add الملف` ثم `git commit`.

لو الموضوع كبر: `git merge --abort` بيلغي الدمج ويرجّعك لحالتك قبل ما تبدأ.

## ٨) حماية `main` (نصيحة مهمة)

على GitHub: **Settings → Branches → Add branch protection rule**

- Branch name pattern: `main`
- ✅ **Require a pull request before merging**
- ✅ **Require status checks to pass** → اختار `CI`
- ✅ **Require conversation resolution**
- ❌ **Allow force pushes** (متخليهاش متفعّلة أبداً)
- ❌ **Allow deletions**

كده مستحيل حد يبوّظ `main` بالغلط، ومستحيل يتنشر كود مش عدّى الفحص.

## ٩) الإصدارات (tags)

التاج = علامة على كوميت معيّن برقم إصدار، عشان تقدر ترجع له بسهولة.

```bash
npm run release -- patch    # بيزوّد الرقم + يحدّث CHANGELOG + يعمل كوميت وتاج
git push origin main
git push origin v1.0.1
gh release create v1.0.1 --generate-notes
```

## ١٠) ترجع عن غلط

| الموقف                        | الأمر                                             |
| ----------------------------- | ------------------------------------------------- |
| غلط في آخر كوميت ولسه مرفوع   | `git commit --amend`                              |
| عايز تلغي كوميت مرفوع         | `git revert <commit>` (بيعمل كوميت جديد بالإلغاء) |
| غلط في ملف قبل أي كوميت       | `git restore الملف`                               |
| عايز تشيل تعديل من الـstaging | `git restore --staged الملف`                      |
| عايز تشوف حالة كوميت قديم     | `git show <commit>`                               |

> **ممنوع `git push --force` على `main` أو `develop`.** بيمسح تاريخ ناس تانية. لو محتاجه فعلاً،
> استخدم `--force-with-lease` على فرعك انت بس، وبعد إبلاغ اللي شغالين معاك.

## ١١) جدول الأوامر السريعة

```bash
git switch main                 # روح للفرع الأساسي
git switch -c feat/name         # فرع جديد
git switch feat/name            # تنقّل بين الفروع
git status                      # إيه اللي حصل
git diff                        # التفاصيل
git add -A                      # حضّر كل التغييرات
git commit -m "feat: …"         # احفظ
git pull                        # هات الجديد
git push                        # ارفع
git log --oneline --graph --all # شجرة الفروع
git branch -d feat/name         # امسح فرع اتدمج
```

## ١٢) خمس أخطاء شائعة وحلولها

1. **"I committed to main by mistake"** — `git switch -c feat/name` (بينقل الكوميت لفرع جديد)،
   وبعدين `git switch main && git reset --hard origin/main`.
2. **"rejected: non-fast-forward"** — حد رفع قبلك: `git pull --rebase` ثم `git push`.
3. **"I deleted a file by mistake"** — `git restore الملف` (لو الكوميت الأخير فيه الملف)،
   أو `git checkout HEAD~1 -- الملف`.
4. **"I'm in detached HEAD"** — `git switch -c feat/recover` عشان تحفظ أي شغل، وبعدين ادمجه.
5. **"my branch is behind"** — `git switch main && git pull && git switch - && git merge main`.
