from django.shortcuts import render
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
class Signup(APIView):
    def post(self, request):
        email= request.data.get("email")
        
