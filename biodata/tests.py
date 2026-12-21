from unittest.mock import Mock, patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase
from rest_framework.test import APIClient


class FileRoutesTests(SimpleTestCase):
    def setUp(self):
        self.client = APIClient()

    def authenticate(self, role="student"):
        self.client.force_authenticate(
            user=Mock(is_authenticated=True), token={"role": role, "user_id": "2412345678"}
        )

    def test_access(self):
        self.assertEqual(self.client.get("/api/files/").status_code, 401)
        self.authenticate("tpo")
        self.assertEqual(self.client.post("/api/biodata/resumes/upload/").status_code, 403)
        self.assertEqual(self.client.delete("/api/biodata/resumes/4/").status_code, 403)

    @patch("utils.views.filemanager")
    def test_file_routes(self, manager):
        self.authenticate()
        manager.list_files.return_value = []
        manager.upload_file.return_value = {"file_id": 4}
        manager.view_file.return_value = {"url": "example"}
        manager.delete_file.return_value = {"file_id": 4}
        file = SimpleUploadedFile("test.pdf", b"%PDF-test")
        self.assertEqual(self.client.post("/api/files/", {"file": file}).status_code, 201)
        self.assertEqual(manager.upload_file.call_args.args[1].name, "test.pdf")
        self.assertEqual(self.client.get("/api/files/").data, [])
        self.assertEqual(self.client.get("/api/files/4/").data["url"], "example")
        self.assertEqual(self.client.delete("/api/files/4/").data["file_id"], 4)
        self.assertEqual(manager.delete_file.call_args.args[1], 4)

    @patch("biodata.views.student_exists", return_value=True)
    @patch("biodata.views.upload_resumes", return_value={})
    @patch("biodata.views.remove_resume_with_file", return_value={})
    def test_resume_routes(self, remove, upload, student_exists):
        self.authenticate()
        files = [SimpleUploadedFile(name, b"%PDF-test") for name in ("a.pdf", "b.pdf")]
        response = self.client.post("/api/biodata/resumes/upload/", {"files": files})
        self.assertEqual(response.status_code, 201)
        self.assertEqual(len(upload.call_args.args[2]), 2)
        self.assertEqual(self.client.delete("/api/biodata/resumes/4/").status_code, 200)
        self.assertEqual(remove.call_args.args[1:], ("2412345678", 4))
