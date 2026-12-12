from django.shortcuts import render
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from .service import generate_password, validate_email
class Signup(APIView):
    def post(self, request):
        email= request.data.get("email")
        if (validate_email(email)):
            return Response( status=status.HTTP_400_BAD_REQUEST)
        else:
            generate_password()


